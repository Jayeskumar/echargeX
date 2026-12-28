import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { devanagariTextAdjustments, useDevanagariUI } from '@/i18n/script';
import { useTheme } from '@/theme';
import type { ThemeColors, TypographyVariant } from '@/theme/tokens';

type ColorKey = { [K in keyof ThemeColors]: ThemeColors[K] extends string ? K : never }[keyof ThemeColors];

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: ColorKey | (string & {});
  align?: 'left' | 'center' | 'right';
  weight?: '400' | '500' | '600' | '700' | '800';
  /** Tabular numbers for counters, prices, distances. */
  tabular?: boolean;
}

export function Text({ variant = 'body', color = 'text', align, weight, tabular, style, ...rest }: TextProps) {
  const theme = useTheme();
  const devanagari = useDevanagariUI();
  const resolved = (theme.colors as unknown as Record<string, unknown>)[color];
  const base = theme.typography[variant];
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={rest.maxFontSizeMultiplier ?? 1.6}
      style={[
        base,
        devanagari ? devanagariTextAdjustments(base) : null,
        { color: typeof resolved === 'string' ? resolved : color },
        align ? { textAlign: align } : null,
        weight ? { fontWeight: weight } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
