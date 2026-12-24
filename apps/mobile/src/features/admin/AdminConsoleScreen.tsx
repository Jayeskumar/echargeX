import { VENDOR_STATUS_META, VENDOR_STATUSES, type VendorStatus } from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';

import { useAdminStats, useAdminVendors } from '@/api/hooks/admin';
import { EmptyState, ErrorState, IconButton, Skeleton, SkeletonListItem, Text } from '@/components/ui';
import { useVendorSignOut } from '@/features/vendor/account/useVendorSignOut';
import { ChoiceChips } from '@/features/vendor/components/FormBits';
import { KpiTile } from '@/features/vendor/components/KpiTile';
import { formatInt } from '@/features/vendor/format';
import { useTheme } from '@/theme';

import { AdminVendorRow } from './components/AdminVendorRow';

type Filter = VendorStatus | 'ALL';

export function AdminConsoleScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const [filter, setFilter] = useState<Filter>('PENDING');
  const stats = useAdminStats();
  const vendors = useAdminVendors(filter === 'ALL' ? undefined : filter);
  const signOut = useVendorSignOut();
  const open = useCallback((id: string) => router.push(`/admin/vendor/${id}`), []);

  const counts = stats.data?.vendors;
  const total = counts ? VENDOR_STATUSES.reduce((s, k) => s + (counts[k] ?? 0), 0) : undefined;
  const label = (f: Filter) => {
    const base = f === 'ALL' ? tr('console.filterAll') : tr(`console.filter.${f}`);
    const n = f === 'ALL' ? total : counts?.[f];
    return n === undefined ? base : `${base} · ${n}`;
  };

  const header = (
    <View style={{ gap: t.spacing.lg, paddingBottom: t.spacing.md }}>
      <Text variant="callout" color="textMuted">
        {tr('console.subtitle')}
      </Text>
      {stats.isPending ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={116} width="auto" radius={t.radii.lg} style={{ flexBasis: '46%', flexGrow: 1 }} />
          ))}
        </View>
      ) : stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} title={tr('console.statsError')} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
          <KpiTile
            testID="admin-kpi-pending"
            icon={VENDOR_STATUS_META.PENDING.icon}
            tone="warning"
            label={tr('stats.pending')}
            value={formatInt(stats.data.vendors.PENDING ?? 0)}
            caption={tr('stats.pendingCaption')}
            onPress={() => setFilter('PENDING')}
          />
          <KpiTile icon={VENDOR_STATUS_META.APPROVED.icon} tone="success" label={tr('stats.approved')} value={formatInt(stats.data.vendors.APPROVED ?? 0)} />
          <KpiTile
            icon="ev-station"
            tone="brand"
            label={tr('stats.stations')}
            value={`${formatInt(stats.data.publishedStations)}/${formatInt(stats.data.stations)}`}
            caption={tr('stats.stationsCaption')}
          />
          <KpiTile icon="power-plug-outline" tone="info" label={tr('stats.connectors')} value={formatInt(stats.data.connectors)} />
          <KpiTile icon="account-group-outline" tone="info" label={tr('stats.drivers')} value={formatInt(stats.data.drivers)} />
          <KpiTile icon="message-alert-outline" tone={stats.data.openIssues > 0 ? 'danger' : 'neutral'} label={tr('stats.openIssues')} value={formatInt(stats.data.openIssues)} />
        </View>
      )}
      <Text variant="h3" accessibilityRole="header">
        {tr('console.queueTitle')}
      </Text>
      <ChoiceChips<Filter>
        scroll
        value={filter}
        onChange={setFilter}
        options={(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ALL'] as Filter[]).map((f) => ({ value: f, label: label(f) }))}
      />
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: tr('console.title'),
          headerRight: () => <IconButton icon="logout" accessibilityLabel={tr('console.signOut')} onPress={signOut} testID="admin-sign-out" />,
        }}
      />
      <FlatList
        style={{ backgroundColor: t.colors.background }}
        data={vendors.data ?? []}
        keyExtractor={(v) => v.id}
        renderItem={({ item }) => <AdminVendorRow vendor={item} onPress={open} />}
        ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          vendors.isPending ? (
            <View>
              <SkeletonListItem />
              <SkeletonListItem />
              <SkeletonListItem />
            </View>
          ) : vendors.isError ? (
            <ErrorState error={vendors.error} onRetry={() => vendors.refetch()} />
          ) : (
            <EmptyState
              icon={filter === 'PENDING' ? 'check-all' : 'store-search-outline'}
              title={filter === 'PENDING' ? tr('console.emptyPendingTitle') : tr('console.emptyTitle')}
              message={filter === 'PENDING' ? tr('console.emptyPendingBody') : tr('console.emptyBody')}
            />
          )
        }
        contentContainerStyle={{ padding: t.layout.screenPadding, paddingBottom: t.spacing.huge, flexGrow: 1 }}
        refreshing={vendors.isRefetching || stats.isRefetching}
        onRefresh={() => {
          vendors.refetch();
          stats.refetch();
        }}
        testID="admin-console"
      />
    </>
  );
}
