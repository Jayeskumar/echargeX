import React from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { ElevationLevel, SpacingToken } from '@/theme/tokens';

export interface CardProps {
  children: React.ReactNode;
  onPress?: PressableProps['onPress'];
  padding?: SpacingToken;
  elevation?: ElevationLevel;
  bordered?: boolean;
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
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const t = useTheme();
  const base: ViewStyle = {
    backgroundColor: t.colors.surface,
    borderRadius: t.radii.lg,
    padding: t.spacing[padding],
    borderWidth: bordered ? 1 : 0,
    borderColor: t.colors.border,
    ...t.elevation(t.isDark ? 0 : elevation),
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
      style={({ pressed }) => [base, pressed ? { opacity: 0.92, transform: [{ scale: 0.995 }] } : null, style]}
    >
      {children}
    </Pressable>
  );
}
