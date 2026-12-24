import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ColorValue } from 'react-native';

import { useMyVendor, useVendorDashboard } from '@/api/hooks/vendor';
import { Button, ErrorState, Icon, LoadingState } from '@/components/ui';
import { useVendorSignOut } from '@/features/vendor/account/useVendorSignOut';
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
  const dashboard = useVendorDashboard({ enabled: allowed });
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

  const openIssues = dashboard.data?.openIssues ?? 0;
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
          title: tr('tabs.stations'),
          tabBarAccessibilityLabel: tr('tabs.stations'),
          tabBarIcon: tabIcon('ev-station'),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: tr('tabs.inbox'),
          tabBarAccessibilityLabel: openIssues > 0 ? tr('tabs.inboxA11y', { count: openIssues }) : tr('tabs.inbox'),
          tabBarBadge: openIssues > 0 ? (openIssues > 99 ? '99+' : openIssues) : undefined,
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
