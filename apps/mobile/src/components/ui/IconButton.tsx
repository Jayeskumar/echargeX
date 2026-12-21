import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

export interface IconButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  icon: IconName | string;
  /** Required: icon-only controls must be labelled for screen readers. */
  accessibilityLabel: string;
  variant?: 'plain' | 'filled' | 'tonal' | 'surface';
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, variant = 'plain', size = 22, color, style, onPress, ...rest }: IconButtonProps) {
  const t = useTheme();
  const dim = Math.max(t.layout.minTouchTarget, size + 20);
  const bg =
    variant === 'filled' ? t.colors.primary : variant === 'tonal' ? t.colors.primarySoft : variant === 'surface' ? t.colors.surface : 'transparent';
  const fg = color ?? (variant === 'filled' ? t.colors.onPrimary : variant === 'tonal' ? t.colors.toneFg.brand : t.colors.text);
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={4}
      onPress={(e) => {
        haptics.selection();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        {
          width: dim,
          height: dim,
          borderRadius: dim / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed && variant === 'plain' ? t.colors.surfaceAlt : bg,
          opacity: rest.disabled ? 0.4 : pressed ? 0.85 : 1,
        },
        variant === 'surface' ? t.elevation(2) : null,
        style,
      ]}
      {...rest}
    >
      <Icon name={icon} size={size} color={fg} />
    </Pressable>
  );
}
