import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { ThemeColors } from '@/theme/tokens';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

type ColorKey = { [K in keyof ThemeColors]: ThemeColors[K] extends string ? K : never }[keyof ThemeColors];

export interface IconProps {
  /** MaterialCommunityIcons glyph name (strings from shared metadata are accepted). */
  name: IconName | string;
  size?: number;
  /** Semantic theme colour key or raw colour string. */
  color?: ColorKey | (string & {});
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

export function Icon({ name, size = 20, color = 'text', style, accessibilityLabel }: IconProps) {
  const { colors } = useTheme();
  const resolved = (colors as unknown as Record<string, unknown>)[color];
  return (
    <MaterialCommunityIcons
      name={name as IconName}
      size={size}
      color={typeof resolved === 'string' ? resolved : color}
      style={style}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
    />
  );
}
