import React from 'react';
import { Pressable, ScrollView, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { Chip, Icon, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

/** Titled card grouping related form fields. */
export function FormSection({
  title,
  subtitle,
  icon,
  children,
  right,
  style,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.colors.surface,
          borderRadius: t.radii.lg,
          borderWidth: 1,
          borderColor: t.colors.border,
          padding: t.spacing.lg,
          gap: t.spacing.md,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        {icon ? <Icon name={icon} size={20} color="primary" /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" color="textMuted">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export function CheckboxRow({
  checked,
  onChange,
  children,
  error,
  accessibilityLabel,
  testID,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
  error?: string;
  accessibilityLabel: string;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md }}>
        <Pressable
          testID={testID}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel={accessibilityLabel}
          hitSlop={10}
          onPress={() => {
            haptics.selection();
            onChange(!checked);
          }}
          style={{
            width: t.layout.minTouchTarget,
            height: t.layout.minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
            marginLeft: -t.spacing.sm,
            marginTop: -t.spacing.sm,
          }}
        >
          <Icon
            name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={26}
            color={error ? 'danger' : checked ? 'primary' : 'textMuted'}
          />
        </Pressable>
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
}

/** Single- or multi-select chip group. Wraps by default; `scroll` makes it a horizontal strip. */
export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  label,
  scroll,
  error,
  helper,
}: {
  options: ChoiceOption<T>[];
  value: T | T[];
  onChange: (value: T) => void;
  label?: string;
  scroll?: boolean;
  error?: string;
  helper?: string;
}) {
  const t = useTheme();
  const isSelected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  const chips = options.map((o) => (
    <Chip key={o.value} testID={`choice-${o.value}`} label={o.label} icon={o.icon} selected={isSelected(o.value)} onPress={() => onChange(o.value)} />
  ));
  return (
    <View style={{ gap: t.spacing.xs }}>
      {label ? (
        <Text variant="label" color="textMuted">
          {label}
        </Text>
      ) : null}
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.sm, paddingVertical: t.spacing.xxs }}>
          {chips}
        </ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>{chips}</View>
      )}
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" color="textMuted">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, minHeight: t.layout.minTouchTarget }}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {description ? (
          <Text variant="caption" color="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID}
        value={value}
        disabled={disabled}
        onValueChange={(v) => {
          haptics.selection();
          onChange(v);
        }}
        accessibilityLabel={label}
        accessibilityHint={description}
        trackColor={{ true: t.colors.primary, false: t.colors.borderStrong }}
        thumbColor={t.colors.surface}
      />
    </View>
  );
}

/** Key/value summary row used on review & detail screens. */
export function SummaryRow({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.xs }}>
      <Text variant="caption" color="textMuted" style={{ width: 120 }}>
        {label}
      </Text>
      <Text variant={mono ? 'mono' : 'callout'} style={{ flex: 1 }} selectable>
        {value && value.length > 0 ? value : '—'}
      </Text>
    </View>
  );
}
