import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useMyVendor, useVendorDashboard } from '@/api/hooks/vendor';
import { Button, ErrorState, Icon, LoadingState } from '@/components/ui';
import { useVendorSignOut } from '@/features/vendor/account/useVendorSignOut';
import { useTheme } from '@/theme';

/**
 * Main vendor sections. Only APPROVED vendors get here; PENDING / REJECTED / SUSPENDED
 * vendors are routed to the verification status screen.
 */
export default function VendorTabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const vendor = useMyVendor();
  const approved = vendor.data?.status === 'APPROVED';
  const dashboard = useVendorDashboard({ enabled: approved });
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
  if (!approved) return <Redirect href="/vendor/pending" />;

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
          tabBarIcon: ({ color, size }) => <Icon name="view-dashboard-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="stations"
        options={{
          title: tr('tabs.stations'),
          tabBarAccessibilityLabel: tr('tabs.stations'),
          tabBarIcon: ({ color, size }) => <Icon name="ev-station" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: tr('tabs.inbox'),
          tabBarAccessibilityLabel: openIssues > 0 ? tr('tabs.inboxA11y', { count: openIssues }) : tr('tabs.inbox'),
          tabBarBadge: openIssues > 0 ? (openIssues > 99 ? '99+' : openIssues) : undefined,
          tabBarBadgeStyle: { backgroundColor: t.colors.danger },
          tabBarIcon: ({ color, size }) => <Icon name="message-alert-outline" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: tr('tabs.account'),
          tabBarAccessibilityLabel: tr('tabs.account'),
          tabBarIcon: ({ color, size }) => <Icon name="store-cog-outline" color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
