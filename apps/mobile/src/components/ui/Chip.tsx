import React from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName | string;
  /** Show a trailing chevron (e.g. chip opens a picker). */
  dropdown?: boolean;
  count?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Chip({ label, selected = false, onPress, icon, dropdown, count, disabled, style, testID }: ChipProps) {
  const t = useTheme();
  const fg = selected ? t.colors.toneFg.brand : t.colors.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      disabled={disabled || !onPress}
      onPress={() => {
        haptics.selection();
        onPress?.();
      }}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 36,
          paddingHorizontal: t.spacing.md,
          borderRadius: t.radii.pill,
          borderWidth: 1,
          borderColor: selected ? t.colors.primary : t.colors.border,
          backgroundColor: selected ? t.colors.primarySoft : t.colors.surface,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          gap: t.spacing.xs,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="label" color={fg} numberOfLines={1}>
        {label}
      </Text>
      {count ? (
        <Text variant="label" color={t.colors.onPrimary} style={{ backgroundColor: t.colors.primary, borderRadius: 9, minWidth: 18, textAlign: 'center', paddingHorizontal: 4, overflow: 'hidden' }}>
          {count}
        </Text>
      ) : null}
      {dropdown ? <Icon name="chevron-down" size={16} color={fg} /> : null}
    </Pressable>
  );
}
