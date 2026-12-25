import type { PartnerCategory } from '@echargex/shared';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { PressableScale } from './usePressScale';

export interface StatTileProps {
  label: string;
  /** Pre-formatted value string, or a node such as `<MoneyText />`. */
  value: React.ReactNode;
  icon?: IconName | string;
  /** Accent: semantic tone (default `'brand'`) or a partner category. */
  tone?: Tone;
  category?: PartnerCategory;
  /** Change indicator, e.g. `{ label: '+12%', direction: 'up' }`. */
  delta?: { label: string; direction: 'up' | 'down' | 'flat'; /** Up is bad (e.g. costs). */ invert?: boolean };
  caption?: string;
  variant?: 'surface' | 'tonal';
  onPress?: () => void;
  /** Spoken summary; defaults to "label, value, delta". Required when `value` is a node without text. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** KPI tile for dashboards (earnings, sessions, kWh). Lay out 2-up with `flex: 1` / `ActionGrid`-style rows. */
export function StatTile({ label, value, icon, tone = 'brand', category, delta, caption, variant = 'surface', onPress, accessibilityLabel, style, testID }: StatTileProps) {
  const t = useTheme();
  const accent = category ? t.colors.category[category].accent : t.colors.toneFg[tone];
  const soft = category ? t.colors.category[category].soft : t.colors.toneBg[tone];
  const good = delta ? (delta.direction === 'up') !== !!delta.invert : true;
  const deltaTone: Tone = !delta || delta.direction === 'flat' ? 'neutral' : good ? 'success' : 'danger';
  const deltaIcon = delta?.direction === 'up' ? 'trending-up' : delta?.direction === 'down' ? 'trending-down' : 'trending-neutral';
  const spoken = accessibilityLabel ?? [label, typeof value === 'string' || typeof value === 'number' ? String(value) : undefined, delta?.label, caption].filter(Boolean).join(', ');

  const content = (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        {icon ? (
          <View style={{ width: 32, height: 32, borderRadius: t.radii.md, backgroundColor: variant === 'tonal' ? t.colors.surface : soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={18} color={accent} />
          </View>
        ) : null}
        <Text variant="caption" color="textMuted" style={{ flex: 1 }} numberOfLines={2}>
          {label}
        </Text>
      </View>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text variant="amount" tabular numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
      ) : (
        value
      )}
      {delta || caption ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, flexWrap: 'wrap' }}>
          {delta ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: t.radii.pill, backgroundColor: t.colors.toneBg[deltaTone] }}>
              <Icon name={deltaIcon} size={14} color={t.colors.toneFg[deltaTone]} />
              <Text variant="captionStrong" color={t.colors.toneFg[deltaTone]} tabular>
                {delta.label}
              </Text>
            </View>
          ) : null}
          {caption ? (
            <Text variant="caption" color="textSubtle" style={{ flexShrink: 1 }}>
              {caption}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const box: ViewStyle = {
    padding: t.spacing.lg,
    borderRadius: t.radii.lg,
    backgroundColor: variant === 'tonal' ? soft : t.colors.surface,
    borderWidth: variant === 'tonal' ? 0 : 1,
    borderColor: t.colors.border,
    minHeight: 96,
    ...(variant === 'surface' ? t.elevation(t.isDark ? 0 : 1) : null),
  };

  if (!onPress) {
    return (
      <View style={[box, style]} accessible accessibilityLabel={spoken} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress} testID={testID} containerStyle={style} style={box}>
      {content}
    </PressableScale>
  );
}
