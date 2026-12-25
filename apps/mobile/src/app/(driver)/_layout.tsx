import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActiveSession } from '@/api/hooks';
import { Icon } from '@/components/ui';
import { useTheme } from '@/theme';

export const unstable_settings = { initialRouteName: 'home' };

const TAB_BAR_CONTENT_HEIGHT = 58;

/** Driver bottom tabs: Home (super-app hub), Explore (map/list), Activity, Profile. Saved stations stay routable at /favorites. */
export default function DriverTabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const active = useActiveSession();
  const live = !!active.data;
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.primary,
        tabBarInactiveTintColor: t.colors.textMuted,
        tabBarStyle: {
          backgroundColor: t.colors.tabBar,
          borderTopColor: t.colors.tabBarBorder,
          borderTopWidth: 1,
          // The default 49pt bar only fits a 10pt label; ours is 11pt and scales with the system font size.
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: true,
        sceneStyle: { backgroundColor: t.colors.background },
        animation: 'fade',
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: tr('tabs.home'),
          tabBarAccessibilityLabel: tr('tabs.homeA11y'),
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'home-lightning-bolt' : 'home-lightning-bolt-outline'} size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: tr('tabs.explore'),
          tabBarAccessibilityLabel: tr('tabs.exploreA11y'),
          tabBarButtonTestID: 'tab-explore',
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'map-marker-radius' : 'map-marker-radius-outline'} size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: tr('tabs.activity'),
          tabBarAccessibilityLabel: live ? tr('tabs.activityLiveA11y') : tr('tabs.activityA11y'),
          tabBarButtonTestID: 'tab-activity',
          tabBarBadge: live ? '' : undefined,
          tabBarBadgeStyle: { backgroundColor: t.colors.primary, minWidth: 10, maxHeight: 10, borderRadius: 5, marginTop: 4 },
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'clipboard-text-clock' : 'clipboard-text-clock-outline'} size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: tr('tabs.profile'),
          tabBarAccessibilityLabel: tr('tabs.profileA11y'),
          tabBarButtonTestID: 'tab-profile',
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'account-circle' : 'account-circle-outline'} size={size} color={color as string} />,
        }}
      />
      {/* Saved stations: no longer a tab (reachable from Home and Profile), still a tab-bar screen at /favorites. */}
      <Tabs.Screen name="favorites" options={{ href: null, title: tr('tabs.favorites') }} />
    </Tabs>
  );
}
