import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ColorValue } from 'react-native';

import { useVendorBookings } from '@/api/hooks';
import { useMyVendor, useVendorDashboard } from '@/api/hooks/vendor';
import { Button, ErrorState, Icon, LoadingState } from '@/components/ui';
import { useVendorSignOut } from '@/features/vendor/account/useVendorSignOut';
import { partnerCapabilities } from '@/features/vendor/commerce/money';
import { useTheme } from '@/theme';

function tabIcon(name: string) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  }
  return TabIcon;
}

/**
 * Main vendor sections. APPROVED vendors get full access; PENDING vendors can prepare unpublished
 * drafts (screens show a "publish once verified" message). REJECTED / SUSPENDED vendors are
 * read-only and are routed to the verification status screen.
 */
export default function VendorTabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const vendor = useMyVendor();
  const status = vendor.data?.status;
  const allowed = status === 'APPROVED' || status === 'PENDING';
  const caps = partnerCapabilities(vendor.data);
  const dashboard = useVendorDashboard({ enabled: allowed && caps.hasStations });
  const confirmed = useVendorBookings('CONFIRMED');
  const signOut = useVendorSignOut();

  if (vendor.isPending) return <LoadingState message={tr('loading')} />;
  if (vendor.isError) {
    return (
      <View style={{ flex: 1, backgroundColor: t.colors.background, paddingBottom: t.spacing.xxxl }}>
        <ErrorState error={vendor.error} onRetry={() => vendor.refetch()} />
        <Button title={tr('account.signOut')} variant="ghost" onPress={signOut} style={{ alignSelf: 'center' }} />
      </View>
    );
  }
  if (!allowed) return <Redirect href="/vendor/pending" />;

  const openIssues = caps.hasStations ? (dashboard.data?.openIssues ?? 0) : 0;
  const newBookings = caps.hasServices ? (confirmed.data?.length ?? 0) : 0;
  const inboxCount = openIssues + newBookings;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.primary,
        tabBarInactiveTintColor: t.colors.textMuted,
        tabBarStyle: { backgroundColor: t.colors.tabBar, borderTopColor: t.colors.tabBarBorder },
        tabBarLabelStyle: { fontWeight: '600' },
        sceneStyle: { backgroundColor: t.colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr('tabs.dashboard'),
          tabBarAccessibilityLabel: tr('tabs.dashboard'),
          tabBarIcon: tabIcon('view-dashboard-outline'),
        }}
      />
      <Tabs.Screen
        name="stations"
        options={{
          // Only charging networks manage stations (the route stays reachable for deep links).
          href: caps.hasStations ? undefined : null,
          title: tr('tabs.stations'),
          tabBarAccessibilityLabel: tr('tabs.stations'),
          tabBarIcon: tabIcon('ev-station'),
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          href: caps.hasServices ? undefined : null,
          title: tr('tabs.services'),
          tabBarAccessibilityLabel: tr('tabs.services'),
          tabBarIcon: tabIcon('toolbox-outline'),
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: tr('tabs.earnings'),
          tabBarAccessibilityLabel: tr('tabs.earnings'),
          tabBarIcon: tabIcon('wallet-outline'),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: tr('tabs.inbox'),
          tabBarAccessibilityLabel: inboxCount > 0 ? tr('tabs.inboxPendingA11y', { count: inboxCount }) : tr('tabs.inbox'),
          tabBarBadge: inboxCount > 0 ? (inboxCount > 99 ? '99+' : inboxCount) : undefined,
          tabBarBadgeStyle: { backgroundColor: t.colors.danger },
          tabBarIcon: tabIcon('message-alert-outline'),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: tr('tabs.account'),
          tabBarAccessibilityLabel: tr('tabs.account'),
          tabBarIcon: tabIcon('store-cog-outline'),
        }}
      />
    </Tabs>
  );
}
