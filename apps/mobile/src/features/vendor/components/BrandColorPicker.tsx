import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { BRAND_SWATCHES, ON_BRAND_COLOR } from '../constants';

export interface BrandColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  helper?: string;
  error?: string;
}

/** Palette of accessible brand swatches (radio group). */
export function BrandColorPicker({ value, onChange, label, helper, error }: BrandColorPickerProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const size = t.layout.minTouchTarget;
  return (
    <View style={{ gap: t.spacing.sm }}>
      {label ? (
        <Text variant="label" color="textMuted">
          {label}
        </Text>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        {BRAND_SWATCHES.map((s) => {
          const selected = s.hex.toUpperCase() === value.toUpperCase();
          return (
            <Pressable
              key={s.hex}
              testID={`swatch-${s.name}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={tr('brandColor.swatchA11y', { name: s.name })}
              onPress={() => {
                haptics.selection();
                onChange(s.hex);
              }}
              style={({ pressed }) => ({
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: s.hex,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: selected ? 3 : 0,
                borderColor: t.colors.text,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              {selected ? <Icon name="check" size={22} color={ON_BRAND_COLOR} /> : null}
            </Pressable>
          );
        })}
      </View>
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
