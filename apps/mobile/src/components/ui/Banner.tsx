import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function Banner({
  tone = 'info',
  icon,
  title,
  message,
  actionLabel,
  onAction,
  style,
}: {
  tone?: Tone;
  icon?: IconName | string;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="summary"
      style={[{ flexDirection: 'row', gap: t.spacing.md, padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: t.colors.toneBg[tone] }, style]}
    >
      {icon ? <Icon name={icon} size={20} color={t.colors.toneFg[tone]} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <Text variant="bodyStrong" color={t.colors.toneFg[tone]}>
            {title}
          </Text>
        ) : null}
        <Text variant="callout" color={t.colors.toneFg[tone]}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8} style={{ marginTop: t.spacing.xs }}>
            <Text variant="label" color={t.colors.toneFg[tone]} style={{ textDecorationLine: 'underline' }}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
