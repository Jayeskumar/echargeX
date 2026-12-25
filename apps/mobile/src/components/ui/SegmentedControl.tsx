import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName | string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  /** Optional label for the whole group (e.g. "Sort by"). */
  accessibilityLabel?: string;
  /** Per-segment testIDs are `${testID}-${value}`. */
  testID?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, style, accessibilityLabel, testID }: SegmentedControlProps<T>) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[{ flexDirection: 'row', backgroundColor: t.colors.surfaceAlt, borderRadius: t.radii.md, padding: 3 }, style]}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            testID={testID ? `${testID}-${o.value}` : undefined}
            // 38dp segment + 3dp track padding + hitSlop = ≥ 44dp effective target.
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
              if (!selected) {
                haptics.selection();
                onChange(o.value);
              }
            }}
            style={{
              flex: 1,
              minHeight: 38,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: t.radii.sm + 2,
              paddingHorizontal: t.spacing.sm,
              backgroundColor: selected ? t.colors.surfaceElevated : 'transparent',
              ...(selected ? t.elevation(1) : {}),
            }}
          >
            {o.icon ? <Icon name={o.icon} size={16} color={selected ? 'text' : 'textMuted'} /> : null}
            <Text variant="label" color={selected ? 'text' : 'textMuted'} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
