import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { useFavoriteIds } from '@/api/hooks';
import { useTheme } from '@/theme';

export const unstable_settings = { initialRouteName: 'explore' };

const TAB_BAR_CONTENT_HEIGHT = 58;

/** Driver bottom tabs: Explore (map/list), Saved stations, Profile. */
export default function DriverTabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const favorites = useFavoriteIds();
  const savedCount = favorites.data?.length ?? 0;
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
        name="explore"
        options={{
          title: tr('tabs.explore'),
          tabBarAccessibilityLabel: tr('tabs.exploreA11y'),
          tabBarButtonTestID: 'tab-explore',
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'map-marker-radius' : 'map-marker-radius-outline'} size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: tr('tabs.favorites'),
          tabBarAccessibilityLabel: tr('tabs.favoritesA11y'),
          tabBarButtonTestID: 'tab-favorites',
          tabBarBadge: savedCount > 0 ? savedCount : undefined,
          tabBarBadgeStyle: { backgroundColor: t.colors.primary, color: t.colors.onPrimary, fontSize: 10 },
          tabBarIcon: ({ color, size, focused }) => <Icon name={focused ? 'heart' : 'heart-outline'} size={size} color={color as string} />,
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
    </Tabs>
  );
}
