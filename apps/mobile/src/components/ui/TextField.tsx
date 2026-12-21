import React, { forwardRef, useState } from 'react';
import { Pressable, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  helper?: string;
  leftIcon?: IconName | string;
  /** Adds a show/hide toggle for passwords. */
  secureToggle?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  required?: boolean;
  /** Trailing element, e.g. a unit label "kW". */
  suffix?: string;
}

export const TextField = forwardRef<React.ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, error, helper, leftIcon, secureToggle, containerStyle, required, suffix, secureTextEntry, editable = true, ...rest },
  ref,
) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const borderColor = error ? t.colors.danger : focused ? t.colors.primary : t.colors.border;
  return (
    <View style={[{ gap: t.spacing.xs }, containerStyle]}>
      {label ? (
        <Text variant="label" color="textMuted">
          {label}
          {required ? <Text variant="label" color="danger"> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: rest.multiline ? 'flex-start' : 'center',
          minHeight: 48,
          borderWidth: focused ? 2 : 1,
          borderColor,
          borderRadius: t.radii.md,
          backgroundColor: editable ? t.colors.inputBg : t.colors.surfaceAlt,
          paddingHorizontal: focused ? t.spacing.md - 1 : t.spacing.md,
          gap: t.spacing.sm,
        }}
      >
        {leftIcon ? <Icon name={leftIcon} size={20} color="textMuted" /> : null}
        <TextInput
          ref={ref}
          editable={editable}
          placeholderTextColor={t.colors.textSubtle}
          selectionColor={t.colors.primary}
          secureTextEntry={secureToggle ? hidden : secureTextEntry}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          accessibilityHint={error ?? helper}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            t.typography.body,
            {
              flex: 1,
              color: t.colors.text,
              paddingVertical: rest.multiline ? t.spacing.md : t.spacing.sm,
              minHeight: rest.multiline ? 96 : undefined,
              textAlignVertical: rest.multiline ? 'top' : 'center',
            },
          ]}
          {...rest}
        />
        {suffix ? (
          <Text variant="callout" color="textMuted">
            {suffix}
          </Text>
        ) : null}
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setHidden((h) => !h)}
          >
            <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color="textMuted" />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" color="textMuted">
          {helper}
        </Text>
      ) : null}
    </View>
  );
});
