import React from 'react';
import { Pressable, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ListItemProps {
  title: string;
  subtitle?: string;
  icon?: IconName | string;
  iconColor?: string;
  /** Right side: value text */
  value?: string;
  /** Right side: switch */
  switchValue?: boolean;
  onSwitchChange?: (v: boolean) => void;
  onPress?: () => void;
  /** Show chevron (default true when onPress is set). */
  chevron?: boolean;
  destructive?: boolean;
  right?: React.ReactNode;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ListItem({
  title,
  subtitle,
  icon,
  iconColor,
  value,
  switchValue,
  onSwitchChange,
  onPress,
  chevron,
  destructive,
  right,
  disabled,
  style,
  testID,
}: ListItemProps) {
  const t = useTheme();
  const showChevron = chevron ?? (!!onPress && switchValue === undefined);
  const fg = destructive ? t.colors.danger : t.colors.text;
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: t.spacing.sm, gap: t.spacing.md }}>
      {icon ? (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: t.radii.md,
            backgroundColor: destructive ? t.colors.toneBg.danger : t.colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={20} color={iconColor ?? fg} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" color={fg}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="callout" color="textMuted" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {switchValue !== undefined ? (
        <Switch
          value={switchValue}
          onValueChange={(v) => {
            haptics.selection();
            onSwitchChange?.(v);
          }}
          disabled={disabled}
          trackColor={{ true: t.colors.primary, false: t.colors.borderStrong }}
          thumbColor="#FFFFFF"
          accessibilityLabel={title}
        />
      ) : null}
      {showChevron ? <Icon name="chevron-right" size={22} color="textSubtle" /> : null}
    </View>
  );
  if (!onPress) return <View style={[{ paddingHorizontal: t.spacing.lg }, style]} testID={testID}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ paddingHorizontal: t.spacing.lg, backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent', opacity: disabled ? 0.5 : 1 }, style]}
    >
      {content}
    </Pressable>
  );
}

/** Grouped settings-style section container. */
export function ListSection({ title, children, footer }: { title?: string; children: React.ReactNode; footer?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.xs }}>
      {title ? (
        <Text variant="overline" color="textMuted" style={{ paddingHorizontal: t.spacing.xs }}>
          {title}
        </Text>
      ) : null}
      <View style={{ backgroundColor: t.colors.surface, borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' }}>
        {children}
      </View>
      {footer ? (
        <Text variant="caption" color="textMuted" style={{ paddingHorizontal: t.spacing.xs }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}
