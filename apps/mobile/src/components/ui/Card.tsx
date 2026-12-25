import React from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { ElevationLevel, RadiusToken, SpacingToken } from '@/theme/tokens';

export interface CardProps {
  children: React.ReactNode;
  onPress?: PressableProps['onPress'];
  padding?: SpacingToken;
  elevation?: ElevationLevel;
  bordered?: boolean;
  /** Corner radius token (default `lg`). */
  radius?: RadiusToken;
  /**
   * `surface` (default) = flat in dark mode; `elevated` = raised surface with a real dark-mode shadow
   * and top highlight; `tonal` = soft brand tint, no border.
   */
  variant?: 'surface' | 'elevated' | 'tonal';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export function Card({
  children,
  onPress,
  padding = 'lg',
  elevation = 1,
  bordered = true,
  radius = 'lg',
  variant = 'surface',
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const t = useTheme();
  const elevated = variant === 'elevated';
  const tonal = variant === 'tonal';
  const base: ViewStyle = {
    backgroundColor: tonal ? t.colors.primarySoft : elevated ? t.colors.surfaceElevated : t.colors.surface,
    borderRadius: t.radii[radius],
    padding: t.spacing[padding],
    borderWidth: bordered && !tonal ? 1 : 0,
    borderColor: elevated && t.isDark ? t.colors.highlight : t.colors.border,
    ...t.elevation(t.isDark && !elevated ? 0 : tonal ? 0 : elevation),
  };
  if (!onPress) {
    return (
      <View style={[base, style]} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [base, pressed ? { opacity: 0.94, transform: [{ scale: 0.985 }] } : null, style]}
    >
      {children}
    </Pressable>
  );
}
