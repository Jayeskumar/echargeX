import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface ExploreSearchBarProps {
  activeFilterCount: number;
  onSearchPress: () => void;
  onFiltersPress: () => void;
}

/** Floating search pill (opens /search) + filters button with an active-count badge. */
export const ExploreSearchBar = memo(function ExploreSearchBar({ activeFilterCount, onSearchPress, onFiltersPress }: ExploreSearchBarProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const shadow = t.elevation(2);
  return (
    <View style={{ flexDirection: 'row', gap: t.spacing.sm, paddingHorizontal: t.layout.screenPadding }}>
      <Pressable
        testID="explore-search"
        accessibilityRole="search"
        accessibilityLabel={tr('explore.searchA11y')}
        accessibilityHint={tr('explore.searchHint')}
        onPress={onSearchPress}
        style={({ pressed }) => [
          {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.spacing.sm,
            minHeight: 48,
            paddingHorizontal: t.spacing.lg,
            borderRadius: t.radii.pill,
            backgroundColor: t.colors.surface,
            borderWidth: t.isDark ? 1 : 0,
            borderColor: t.colors.border,
            opacity: pressed ? 0.9 : 1,
          },
          shadow,
        ]}
      >
        <Icon name="magnify" size={22} color="textMuted" />
        <Text variant="body" color="textSubtle" numberOfLines={1} style={{ flex: 1 }}>
          {tr('explore.searchPlaceholder')}
        </Text>
      </Pressable>
      <Pressable
        testID="explore-filters"
        accessibilityRole="button"
        accessibilityLabel={activeFilterCount ? tr('explore.filtersA11yActive', { count: activeFilterCount }) : tr('explore.filtersA11y')}
        onPress={onFiltersPress}
        style={({ pressed }) => [
          {
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: activeFilterCount ? t.colors.primary : t.colors.surface,
            borderWidth: t.isDark && !activeFilterCount ? 1 : 0,
            borderColor: t.colors.border,
            opacity: pressed ? 0.9 : 1,
          },
          shadow,
        ]}
      >
        <Icon name="tune-variant" size={22} color={activeFilterCount ? t.colors.onPrimary : t.colors.text} />
        {activeFilterCount ? (
          <View
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 5,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: t.colors.text,
              borderWidth: 2,
              borderColor: t.colors.surface,
            }}
          >
            <Text variant="overline" color="surface" tabular style={{ letterSpacing: 0 }}>
              {activeFilterCount}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
});
