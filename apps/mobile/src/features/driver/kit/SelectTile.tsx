import React, { memo } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface SelectTileProps {
  title: string;
  subtitle?: string;
  icon?: string;
  /** Right-aligned value (price, fee). */
  value?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Radio-style selectable card (connector, payment method, start mode). */
export const SelectTile = memo(function SelectTile({ title, subtitle, icon, value, selected, onPress, disabled, accessibilityLabel, style, testID }: SelectTileProps) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityState={{ selected, checked: selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing.md,
          minHeight: t.layout.minTouchTarget + t.spacing.lg,
          paddingHorizontal: t.spacing.lg,
          paddingVertical: t.spacing.md,
          borderRadius: t.radii.lg,
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? t.colors.primary : t.colors.border,
          backgroundColor: selected ? t.colors.primarySoft : pressed ? t.colors.surfaceAlt : t.colors.surface,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: t.radii.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? t.colors.primary : t.colors.surfaceAlt,
          }}
        >
          <Icon name={icon} size={22} color={selected ? t.colors.onPrimary : t.colors.text} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="bodyStrong" tabular>
          {value}
        </Text>
      ) : null}
      <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={selected ? t.colors.primary : t.colors.textSubtle} />
    </Pressable>
  );
});
