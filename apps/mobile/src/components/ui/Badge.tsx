import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface BadgeProps {
  label: string;
  tone?: Tone;
  icon?: IconName | string;
  size?: 'sm' | 'md';
  /** Solid fill instead of the soft tint. */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', icon, size = 'md', solid, style }: BadgeProps) {
  const t = useTheme();
  const solidBg: Record<Tone, string> = {
    brand: t.colors.primary,
    success: t.colors.status.available,
    warning: t.colors.status.busy,
    danger: t.colors.status.offline,
    info: t.colors.info,
    neutral: t.colors.neutral,
  };
  const bg = solid ? solidBg[tone] : t.colors.toneBg[tone];
  const fg = solid ? '#FFFFFF' : t.colors.toneFg[tone];
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          backgroundColor: bg,
          borderRadius: t.radii.pill,
          paddingHorizontal: size === 'sm' ? 6 : 8,
          paddingVertical: size === 'sm' ? 1 : 3,
          gap: 4,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 12 : 14} color={fg} /> : null}
      <Text variant={size === 'sm' ? 'overline' : 'captionStrong'} color={fg} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
