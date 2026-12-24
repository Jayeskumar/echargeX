import React from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible label (also used when `children` renders rich content). */
  label: string;
  children?: React.ReactNode;
  error?: string;
  testID?: string;
}

/** Accessible checkbox with a 44pt touch target; `children` may contain inline links. */
export function Checkbox({ checked, onChange, label, children, error, testID }: CheckboxProps) {
  const t = useTheme();
  const box = 22;
  return (
    <View style={{ gap: t.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm }}>
        <Pressable
          testID={testID}
          accessibilityRole="checkbox"
          accessibilityLabel={label}
          accessibilityState={{ checked }}
          accessibilityHint={error}
          hitSlop={8}
          onPress={() => {
            haptics.selection();
            onChange(!checked);
          }}
          style={{ minWidth: t.layout.minTouchTarget, minHeight: t.layout.minTouchTarget, justifyContent: 'center', marginLeft: -t.spacing.sm, paddingLeft: t.spacing.sm }}
        >
          <View
            style={{
              width: box,
              height: box,
              borderRadius: t.radii.sm,
              borderWidth: 2,
              borderColor: error ? t.colors.danger : checked ? t.colors.primary : t.colors.borderStrong,
              backgroundColor: checked ? t.colors.primary : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {checked ? <Icon name="check-bold" size={14} color="onPrimary" /> : null}
          </View>
        </Pressable>
        <View style={{ flex: 1, paddingTop: t.spacing.md - t.spacing.xxs }}>
          {children ?? (
            <Text variant="callout" color="textMuted">
              {label}
            </Text>
          )}
        </View>
      </View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
